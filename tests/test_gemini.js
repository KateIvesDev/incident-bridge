const { GoogleGenAI } = require('@google/genai');
const ai = new GoogleGenAI({});

async function test() {
  const res = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: 'Say hi in JSON: {"message": "hi"}',
    config: { responseMimeType: "application/json" }
  });
  console.log("res.text exists:", !!res.text);
  console.log("res.text type:", typeof res.text);
  console.log("res.text value:", res.text);
}
test().catch(console.error);
