import os
# RTSP stable-ah irukka TCP use pannum (cv2 import-ku munnadi irukkanum)
os.environ.setdefault('OPENCV_FFMPEG_CAPTURE_OPTIONS', 'rtsp_transport;tcp')

from flask import Flask, request, jsonify, Response
from flask_cors import CORS
import json, base64, sys, time, threading
import numpy as np
import cv2

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

BASE = os.path.dirname(os.path.abspath(__file__))
PHOTOS_DIR = os.path.join(BASE, '..', 'server', 'uploads', 'photos')
CACHE_FILE = os.path.join(BASE, 'students_cache.json')
DET_MODEL = os.path.join(BASE, 'face_detection_yunet_2023mar.onnx')
REC_MODEL = os.path.join(BASE, 'face_recognition_sface_2021dec.onnx')

# ---- Settings (inga maathalaam) ----
PRESENT_THRESHOLD = 0.50   # cosine similarity. Ithuku mela dhaan Present
MARGIN = 0.05              # 1st & 2nd match difference ithu-kum kammi na skip
MIN_FACE_SCORE = 0.85      # face detector confidence
MAX_FACES = 10

# ---- CCTV camera (IP: 172.33.15.101) ----
# USER, PASS-a unga camera username, password-a maathunga
CCTV_URL = os.environ.get('CCTV_URL', 'rtsp://USER:PASS@172.33.15.101:554/stream1')

for p in (DET_MODEL, REC_MODEL):
    if not os.path.exists(p):
        print('MODEL FILE ILLA:', p)
        sys.exit(1)

detector = cv2.FaceDetectorYN.create(DET_MODEL, '', (320, 320), MIN_FACE_SCORE, 0.3, 5000)
recognizer = cv2.FaceRecognizerSF.create(REC_MODEL, '')
det_lock = threading.Lock()

known = []  # {'feat': array, 'student': dict}

# ---- CCTV (RTSP) camera state ----
cam = {'url': '', 'frame': None, 'gen': 0, 'ok': False, 'boxes': None}
cam_lock = threading.Lock()


def get_faces(img):
    h, w = img.shape[:2]
    with det_lock:
        detector.setInputSize((w, h))
        _, faces = detector.detect(img)
    if faces is None:
        return []
    faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
    return faces[:MAX_FACES]


def get_feature(img, face):
    aligned = recognizer.alignCrop(img, face)
    return recognizer.feature(aligned)


def load_photos():
    global known
    known = []
    if not os.path.exists(CACHE_FILE):
        print('No cache file')
        return
    with open(CACHE_FILE, 'r') as f:
        students = json.load(f)
    for s in students:
        if not s.get('photo'):
            continue
        path = os.path.join(PHOTOS_DIR, s['photo'])
        if not os.path.exists(path):
            print('Not found:', s['name'])
            continue
        img = cv2.imread(path)
        if img is None:
            print('Cannot read photo:', s['name'])
            continue
        faces = get_faces(img)
        if not len(faces):
            print('NO FACE in photo:', s['name'], '- clear photo maathunga')
            continue
        feat = get_feature(img, faces[0])
        known.append({'feat': feat, 'student': s})
        print('Loaded:', s['name'])
    print('Total:', len(known), 'students loaded')


def recognize(img):
    """Frame-la irukkura ellaa mugatha kandupidichu match pannum."""
    faces = get_faces(img)
    matches, boxes = [], []
    for face in faces:
        feat = get_feature(img, face)
        scores = []
        for kd in known:
            sc = float(recognizer.match(feat, kd['feat'], cv2.FaceRecognizerSF_FR_COSINE))
            scores.append((sc, kd['student']))
        scores.sort(key=lambda x: x[0], reverse=True)

        if scores and scores[0][0] >= PRESENT_THRESHOLD and \
                (len(scores) == 1 or scores[0][0] - scores[1][0] >= MARGIN):
            sc, st = scores[0]
            result = {'roll': st['roll'], 'name': st['name'],
                      'reg_no': st.get('reg_no', ''),
                      'confidence': round(sc * 100, 1),
                      'matched': True, 'status': 'present'}
        else:
            best = round(scores[0][0] * 100, 1) if scores else 0
            result = {'roll': None, 'name': 'Unknown', 'reg_no': '',
                      'confidence': best, 'matched': False, 'status': 'absent'}
        print('RESULT:', result['name'], result['confidence'], result['status'])
        matches.append(result)
        x, y, w, h = [int(v) for v in face[:4]]
        boxes.append((x, y, w, h, result['name'], result['status']))
    return matches, boxes


# ------------------------------------------------------------------
# Browser camera routes (pazhaya maari, frame anuppina detect pannum)
# ------------------------------------------------------------------
@app.route('/status', methods=['GET', 'OPTIONS'])
def status():
    return jsonify({'ok': True, 'loaded_students': len(known), 'cctv_connected': cam['ok'],
                    'cctv_host': CCTV_URL.split('@')[-1].split('/')[0]})


@app.route('/reload', methods=['POST', 'OPTIONS'])
def reload_data():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    load_photos()
    return jsonify({'ok': True, 'loaded': len(known)})


@app.route('/detect', methods=['POST', 'OPTIONS'])
def detect():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        data = request.json
        if not data or 'frame' not in data:
            return jsonify({'error': 'frame venum'}), 400
        raw = base64.b64decode(data['frame'].split(',')[-1])
        img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            return jsonify({'matches': [], 'faces_found': 0, 'registered_loaded': len(known)})
        matches, _ = recognize(img)
        return jsonify({'matches': matches, 'faces_found': len(matches),
                        'registered_loaded': len(known)})
    except Exception as e:
        print('Detect error:', e)
        return jsonify({'error': str(e), 'matches': [], 'faces_found': 0}), 500


# ------------------------------------------------------------------
# CCTV (RTSP) routes
# ------------------------------------------------------------------
def camera_reader(url, gen):
    """Background thread: CCTV-la irundhu frame-a continuous-ah padikkum.
    Laptop webcam-a ever open pannaadhu (RTSP URL mattum)."""
    while cam['gen'] == gen:
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
        if not cap.isOpened():
            cam['ok'] = False
            print('CCTV open aagala, 2 sec-la marubadi try pannum...')
            time.sleep(2)
            continue
        print('CCTV connected')
        while cam['gen'] == gen:
            ok, frame = cap.read()
            if not ok:
                break
            with cam_lock:
                cam['frame'] = frame
            cam['ok'] = True
        cap.release()
        cam['ok'] = False
        time.sleep(1)


def start_camera(url):
    """CCTV-a connect pannum. (True, '') illa (False, error)."""
    if url.isdigit():
        return False, 'Laptop webcam allowed illa. CCTV URL mattum'
    if cam['url'] == url and cam['ok'] and cam['frame'] is not None:
        return True, ''
    cam['gen'] += 1
    gen = cam['gen']
    cam['url'] = url
    cam['frame'] = None
    cam['ok'] = False
    cam['boxes'] = None
    threading.Thread(target=camera_reader, args=(url, gen), daemon=True).start()
    for _ in range(40):  # max 10 sec wait
        if cam['frame'] is not None:
            return True, ''
        time.sleep(0.25)
    cam['gen'] += 1  # thread-a nirutthidum
    return False, 'CCTV-la irundhu video varala. URL / WiFi / password check pannunga'


@app.route('/camera/connect', methods=['POST', 'OPTIONS'])
def camera_connect():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    ok, err = start_camera(CCTV_URL)
    return jsonify({'ok': ok, 'error': err})


@app.route('/camera/disconnect', methods=['POST', 'OPTIONS'])
def camera_disconnect():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    cam['gen'] += 1
    cam['frame'] = None
    cam['ok'] = False
    return jsonify({'ok': True})


@app.route('/camera/stream')
def camera_stream():
    """Browser-la <img src=...> la live CCTV video kaattum (MJPEG)."""
    gen = cam['gen']

    def generate():
        while cam['gen'] == gen:
            with cam_lock:
                frame = None if cam['frame'] is None else cam['frame'].copy()
            if frame is None:
                time.sleep(0.2)
                continue
            b = cam['boxes']
            if b and time.time() - b[0] < 3:
                for (x, y, w, h, name, status) in b[1]:
                    color = (0, 200, 0) if status == 'present' else (0, 0, 255)
                    cv2.rectangle(frame, (x, y), (x + w, y + h), color, 2)
                    label = name.split(' ')[0] if status == 'present' else 'Unknown'
                    cv2.putText(frame, label, (x, max(15, y - 8)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2)
            fh, fw = frame.shape[:2]
            if fw > 640:
                frame = cv2.resize(frame, (640, int(fh * 640 / fw)))
            ok, jpg = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
            if ok:
                yield (b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' + jpg.tobytes() + b'\r\n')
            time.sleep(0.07)

    return Response(generate(), mimetype='multipart/x-mixed-replace; boundary=frame')


@app.route('/detect_rtsp', methods=['POST', 'OPTIONS'])
def detect_rtsp():
    if request.method == 'OPTIONS':
        return jsonify({'ok': True})
    try:
        with cam_lock:
            frame = None if cam['frame'] is None else cam['frame'].copy()
        if frame is None:
            return jsonify({'matches': [], 'faces_found': 0, 'error': 'CCTV connect aagala'})
        matches, boxes = recognize(frame)
        cam['boxes'] = (time.time(), boxes)
        return jsonify({'matches': matches, 'faces_found': len(matches),
                        'registered_loaded': len(known)})
    except Exception as e:
        print('Detect RTSP error:', e)
        return jsonify({'error': str(e), 'matches': [], 'faces_found': 0}), 500


if __name__ == '__main__':
    print('Loading photos...')
    load_photos()
    print('CCTV connect aagudhu:', CCTV_URL.split('@')[-1])
    threading.Thread(target=lambda: print('CCTV:', start_camera(CCTV_URL)), daemon=True).start()
    print('AI server: http://localhost:5050')
    app.run(port=5050, debug=False, host='0.0.0.0', threaded=True)