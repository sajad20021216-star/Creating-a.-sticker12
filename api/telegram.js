export const config = { api: { bodyParser: { sizeLimit: "4.4mb" } } };

const dataUrl = (u) => {
  const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(u || "");
  return m ? { type: m[1], buf: Buffer.from(m[2], "base64") } : null;
};

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), comps: buf[i + 9] };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  throw new Error("bad jpeg");
}

function jpegToA4Pdf(jpg) {
  const { w, h, comps } = jpegSize(jpg);
  const W = 595.28, H = 841.89;
  const cs = comps === 1 ? "/DeviceGray" : comps === 4 ? "/DeviceCMYK" : "/DeviceRGB";
  const content = q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q;
  const parts = [], offsets = [];
  let len = 0;
  const push = (b) => { const buf = Buffer.isBuffer(b) ? b : Buffer.from(b, "latin1"); parts.push(buf); len += buf.length; };
  const obj = (n, body) => { offsets[n] = len; push(${n} 0 obj\n); push(body); push("\nendobj\n"); };

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>);
  offsets[4] = len;
  push(4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n);
  push(jpg); push("\nendstream\nendobj\n");
  obj(5, << /Length ${content.length} >>\nstream\n${content}\nendstream);

  const xref = len;
  let x = "xref\n0 6\n0000000000 65535 f \n";
  for (let n = 1; n <= 5; n++) x += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
  push(x + trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF);
  return Buffer.concat(parts);
}

async function send(method, form) {
  const r = await fetch(https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}, { method: "POST", body: form });
  if (!r.ok) throw new Error(await r.text());
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = process.env;
  if (!token || !chat) return res.status(500).send("Telegram not configured");

  const { text = "", sheet, original } = req.body || {};
  const caption = ("🆕 طلب جديد\n" + String(text)).slice(0, 1000);

  try {
    const sh = dataUrl(sheet), og = dataUrl(original);
    const f = new FormData();
    f.append("chat_id", chat);

    if (sh && sh.type === "image/jpeg") {
      const pdf = jpegToA4Pdf(sh.buf);
      f.append("caption", caption);
      f.append("document", new Blob([pdf], { type: "application/pdf" }), "print-sheet-A4.pdf");
      await send("sendDocument", f);
    } else {
      f.append("text", caption);
      await send("sendMessage", f);
    }

    if (og) {
      const g = new FormData();
      g.append("chat_id", chat);
      g.append("caption", "التصميم الأصلي");
      g.append("document", new Blob([og.buf], { type: og.type }), og.type === "image/png" ? "original.png" : "original.jpg");
      await send("sendDocument", g);
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(502).send("Failed");
  }
}
