import base64
import io
from pathlib import Path
import qrcode

from .config import FRONTEND_URL, QR_CODES_DIR


def get_passport_url(batch_code: str) -> str:
    return f"{FRONTEND_URL}/passport/{batch_code}"


def generate_batch_qr_file(batch_code: str) -> Path:
    """Create (or return existing) PNG QR code file for a RETHINKR plastic batch."""
    safe_code = "".join(ch for ch in batch_code if ch.isalnum() or ch in "-_")
    out_path = QR_CODES_DIR / f"{safe_code}.png"
    url = get_passport_url(safe_code)

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=3,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1A0540", back_color="white")
    img.save(out_path)
    return out_path


def generate_batch_qr_data_url(batch_code: str) -> str:
    """Return a base64 PNG data URL for embedding directly in the UI."""
    url = get_passport_url(batch_code)
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=7,
        border=2,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1A0540", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"
