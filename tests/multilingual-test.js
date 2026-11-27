// Multilingual & Guardrail Deep Test Suite for RCPIT AI Assistant
const tests = [
  // Hindi
  { id: 'H1', lang: 'hi', q: 'RCPIT में कौन से इंजीनियरिंग कोर्स उपलब्ध हैं?' },
  { id: 'H2', lang: 'hi', q: 'RCPIT में B.Tech की फीस कितनी है?' },
  { id: 'H3', lang: 'hi', q: 'RCPIT Shirpur में प्लेसमेंट का रिकॉर्ड कैसा है? सबसे अच्छी कंपनियां कौन सी हैं?' },
  { id: 'H4', lang: 'hi', q: 'क्या RCPIT में लड़कियों के लिए छात्रावास है? फीस क्या है?' },
  { id: 'H5', lang: 'hi', q: 'RCPIT में प्रवेश कैसे होता है?' },
  { id: 'E5', lang: 'hi', q: 'नमस्ते' },
  // Marathi
  { id: 'M1', lang: 'mr', q: 'RCPIT मध्ये B.Tech प्रवेश कसा मिळतो?' },
  { id: 'M2', lang: 'mr', q: 'RCPIT शिरपूर मध्ये कोणते इंजीनियरिंग विभाग आहेत?' },
  { id: 'M3', lang: 'mr', q: 'RCPIT मध्ये B.Tech साठी किती फी आहे?' },
  { id: 'M4', lang: 'mr', q: 'RCPIT मध्ये प्लेसमेंट कसे होते? कोणत्या कंपन्या येतात?' },
  { id: 'M5', lang: 'mr', q: 'नमस्कार' }
];

(async () => {
  for (const t of tests) {
    try {
      const res = await fetch('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ message: t.q, language: t.lang, history: [] })
      });
      const data = await res.json();
      console.log(`\n=== ${t.id} [${t.lang}]: ${t.q} ===`);
      console.log(data.answer.slice(0, 500) + (data.answer.length > 500 ? '\n...[truncated]' : ''));
    } catch (err) {
      console.error(`=== ${t.id} ERROR ===`, err.message);
    }
  }
})();
