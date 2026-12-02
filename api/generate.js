export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");

  const { prompt } = req.body || {};
  if (!prompt || prompt.length > 1500) return res.status(400).send("Bad prompt");
  if (!process.env.OPENAI_API_KEY) return res.status(500).send("NO_KEY");

  try {
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: Bearer ${process.env.OPENAI_API_KEY},
      },
      body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1024", n: 1 }),
    });
    if (!r.ok) return res.status(502).send(await r.text());
    const data = await r.json();
    const b64 = data.data?.[0]?.b64_json;
    const url = data.data?.[0]?.url;
    return res.json({ image: b64 ? data:image/png;base64,${b64} : url });
  } catch (e) {
    return res.status(500).send("Generation failed");
  }
}
