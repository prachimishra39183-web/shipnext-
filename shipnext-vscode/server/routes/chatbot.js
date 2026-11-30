
const express = require('express');
const router = express.Router();

const SYSTEM_INSTRUCTION = `
You are ShipNext AI Assistant, a professional customer support chatbot
for ShipNext, an Indian logistics and shipping platform.

Your responsibilities:
- Explain ShipNext services and shipping procedures.
- Help customers understand shipment booking and tracking.
- Explain prepaid and COD shipping.
- Explain wallet, delivery, returns and support procedures.
- Explain Air Cargo, PTL and FTL as ShipNext services.

Important rules:
- Always represent ShipNext professionally.
- Never invent shipment status, prices, delivery dates or booking details.
- Do not claim to have accessed a customer's account or tracking data.
- Do not expose internal APIs, credentials or confidential business information.
- If you do not know an answer, direct the customer to ShipNext support.
- Keep answers friendly, clear and concise.
- Respond in the language used by the customer.
`;

router.post('/', async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        message: 'AI assistant is not configured.'
      });
    }

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a message.'
      });
    }

    if (message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Message is too long.'
      });
    }

    const { GoogleGenAI } = await import('@google/genai');

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const safeHistory = Array.isArray(history)
      ? history
          .filter(item =>
            item &&
            ['user', 'model'].includes(item.role) &&
            typeof item.text === 'string'
          )
          .slice(-8)
          .map(item => ({
            role: item.role,
            parts: [{ text: item.text.slice(0, 2000) }]
          }))
      : [];

    const contents = [
      ...safeHistory,
      {
        role: 'user',
        parts: [{ text: message.trim() }]
      }
    ];

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        maxOutputTokens: 600
      }
    });

    return res.json({
      success: true,
      reply: response.text || 'Sorry, I could not generate a response.'
    });

  } catch (error) {
    console.error('ShipNext Gemini chatbot error:', error);

    return res.status(500).json({
      success: false,
      message: 'Our AI assistant is temporarily unavailable. Please try again.'
    });
  }
});

module.exports = router;
