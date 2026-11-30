
import { useState, useRef, useEffect } from 'react';
import API_URL from '../config/api';
import './ShipNextChatbot.css';

function ShipNextChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState([
    {
      role: 'model',
      text: 'Hello! 👋 Welcome to ShipNext. I am your AI shipping assistant. How can I help you today?'
    }
  ]);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (event) => {
    event.preventDefault();

    const message = input.trim();

    if (!message || loading) return;

    const previousMessages = messages;
    const updatedMessages = [
      ...previousMessages,
      { role: 'user', text: message }
    ];

    setMessages(updatedMessages);
    setInput('');
    setLoading(true);

    try {
      const history = previousMessages
        .filter(item => item.role === 'user' || item.role === 'model')
        .slice(-8);

      const response = await fetch(`${API_URL}/api/chatbot`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message,
          history
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Unable to get a response.');
      }

      setMessages(previous => [
        ...previous,
        {
          role: 'model',
          text: data.reply
        }
      ]);
    } catch (error) {
      setMessages(previous => [
        ...previous,
        {
          role: 'model',
          text: error.message || 'Sorry, I am temporarily unavailable. Please try again.'
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sn-ai-widget">

      {isOpen && (
        <div className="sn-ai-window">

          <div className="sn-ai-header">
            <div className="sn-ai-avatar">✦</div>

            <div className="sn-ai-header-info">
              <strong>ShipNext AI</strong>
              <span>
                <i /> Online Assistant
              </span>
            </div>

            <button
              type="button"
              className="sn-ai-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close chatbot"
            >
              ×
            </button>
          </div>

          <div className="sn-ai-messages">

            <div className="sn-ai-welcome-label">
              SHIPNEXT CUSTOMER ASSISTANCE
            </div>

            {messages.map((item, index) => (
              <div
                key={index}
                className={`sn-ai-message ${item.role === 'user' ? 'user' : 'bot'}`}
              >
                {item.role === 'model' && (
                  <span className="sn-ai-message-icon">✦</span>
                )}

                <div className="sn-ai-bubble">
                  {item.text}
                </div>
              </div>
            ))}

            {loading && (
              <div className="sn-ai-message bot">
                <span className="sn-ai-message-icon">✦</span>
                <div className="sn-ai-bubble sn-ai-typing">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="sn-ai-suggestions">
            {['How do I book a shipment?', 'Explain COD shipping', 'How can I track my parcel?'].map((suggestion) => (
              <button
                type="button"
                key={suggestion}
                disabled={loading}
                onClick={() => setInput(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form className="sn-ai-input-area" onSubmit={sendMessage}>
            <input
              type="text"
              placeholder="Ask anything about ShipNext..."
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={loading}
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
            >
              ➤
            </button>
          </form>

          <div className="sn-ai-footer">
            Powered by Gemini AI · ShipNext
          </div>

        </div>
      )}

      <button
        type="button"
        className={`sn-ai-launcher ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? 'Close ShipNext AI' : 'Open ShipNext AI'}
      >
       {isOpen ? '×' : '🤖'}
      </button>

    </div>
  );
}

export default ShipNextChatbot;
