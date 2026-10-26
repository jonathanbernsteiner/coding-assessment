import type { QrView } from "../../lib/team/qr.ts";
import { TWO_FACTOR_TEXT } from "./security-texts.ts";

/** The QR code of a two-factor setup, one SVG path drawn from the server's matrix. */
export function QrCode({ qr }: { readonly qr: QrView }) {
  return (
    <svg className="two-factor-qr" viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={TWO_FACTOR_TEXT.qrLabel} shapeRendering="crispEdges">
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={qr.path} fill="#000" />
    </svg>
  );
}
