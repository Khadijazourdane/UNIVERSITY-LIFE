import json
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from uuid import uuid4


ATTESTATIONS_PATH = "/student/attestations"
ATTESTATION_TYPES = {"Attestation de scolarité", "Attestation de réussite"}
ATTESTATION_REQUESTS = []

ROUTES = {
    ATTESTATIONS_PATH: ATTESTATION_REQUESTS,
    "/student/courses": [
        {
            "title": "Introduction aux bases de données",
            "module": "Bases de données",
            "pdfPath": "/student/courses/introduction-sql.pdf",
        },
    ],
    "/student/grades": [
        {"module": "Bases de données", "score": 15},
        {"module": "Développement mobile", "score": 16},
        {"module": "Réseaux informatiques", "score": 12.5},
    ],
    "/student/absences": [
        {
            "module": "Bases de données",
            "date": "12 novembre 2026",
            "isJustified": True,
        },
        {
            "module": "Réseaux informatiques",
            "date": "5 novembre 2026",
            "isJustified": False,
        },
    ],
    "/student/timetable": [
        {
            "course": "Bases de données",
            "day": "Lundi",
            "startTime": "10 h 30",
            "endTime": "12 h 00",
            "room": "Salle B12",
        },
        {
            "course": "Développement mobile",
            "day": "Lundi",
            "startTime": "14 h 00",
            "endTime": "15 h 30",
            "room": "Salle A04",
        },
        {
            "course": "Réseaux informatiques",
            "day": "Mardi",
            "startTime": "09 h 00",
            "endTime": "10 h 30",
            "room": "Salle C03",
        },
        {
            "course": "Algorithmique",
            "day": "Jeudi",
            "startTime": "11 h 00",
            "endTime": "12 h 30",
            "room": "Salle B08",
        },
    ],
}


class StudentApi(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/student/courses/introduction-sql.pdf":
            pdf = Path(__file__).with_name("assets") / "student" / "introduction-sql.pdf"
            try:
                content = pdf.read_bytes()
            except FileNotFoundError:
                self.send_error(404, "PDF introuvable")
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return

        data = ROUTES.get(self.path)
        if data is None:
            self._send_json(404, {"error": "URL introuvable"})
            return
        self._send_json(200, data)

    def do_OPTIONS(self):
        if self.path != ATTESTATIONS_PATH:
            self._send_json(404, {"error": "URL introuvable"})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self):
        if self.path != ATTESTATIONS_PATH:
            self._send_json(404, {"error": "URL introuvable"})
            return
        if self.headers.get_content_type() != "application/json":
            self._send_json(415, {"error": "Un corps JSON est attendu."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                raise ValueError
            body = json.loads(self.rfile.read(length))
        except ValueError:
            self._send_json(400, {"error": "Corps JSON invalide."})
            return

        request_type = body.get("type") if isinstance(body, dict) else None
        if not isinstance(request_type, str) or request_type not in ATTESTATION_TYPES:
            self._send_json(400, {"error": "Type d’attestation invalide."})
            return

        request = {
            "id": str(uuid4()),
            "type": request_type,
            "requestedAt": datetime.now(timezone.utc).isoformat(),
            "status": "pending",
        }
        ATTESTATION_REQUESTS.insert(0, request)
        self._send_json(201, request)

    def _send_json(self, status, data):
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    print("API étudiante disponible sur http://127.0.0.1:3000")
    HTTPServer(("127.0.0.1", 3000), StudentApi).serve_forever()
