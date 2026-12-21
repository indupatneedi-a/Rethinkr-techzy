import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { CHATBOT_UI, getChatbotReply } from '../data/chatbotKnowledge.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';

function renderRichText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <div key={lineIdx} style={{ marginTop: lineIdx > 0 ? 4 : 0 }}>
        {parts.map((part, idx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code
                key={idx}
                style={{
                  background: 'rgba(124, 58, 237, 0.12)',
                  color: '#4c1d95',
                  padding: '1px 5px',
                  borderRadius: 5,
                  fontSize: '0.8em',
                }}
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

export default function RethinkrChatbot() {
  const { activeLanguage } = useLanguage();
  const ui = CHATBOT_UI[activeLanguage] || CHATBOT_UI.en;
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'bot', text: ui.greeting },
  ]);
  const endRef = useRef(null);

  // Reset greeting neatly when the user switches preferred language
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ id: 'welcome', role: 'bot', text: ui.greeting }];
      }
      return prev;
    });
  }, [activeLanguage, ui.greeting]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const ask = (text) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    const reply = getChatbotReply(clean, activeLanguage);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: 'user', text: clean },
      { id: `b_${Date.now() + 1}`, role: 'bot', text: reply },
    ]);
    setInput('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <div className="no-print">
      {open && (
        <section className="chat-panel" role="dialog" aria-label={ui.headerTitle}>
          <header className="chat-header">
            <div className="row-wrap" style={{ gap: '0.6rem' }}>
              <span className="chat-avatar">
                <Bot size={18} color="#fff" />
              </span>
              <div>
                <div className="chat-title">{ui.headerTitle}</div>
                <div className="chat-sub">{ui.headerSub}</div>
              </div>
            </div>
            <button
              type="button"
              className="chat-close"
              onClick={() => setOpen(false)}
              aria-label="Close chatbot"
            >
              <X size={18} />
            </button>
          </header>

          <div className="chat-messages">
            {messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.role === 'user' ? 'user' : 'bot'}`}>
                {renderRichText(m.text)}
              </div>
            ))}

            <div className="chat-chips">
              {ui.quickQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="chat-chip"
                  onClick={() => ask(q)}
                >
                  <Sparkles size={11} /> {q}
                </button>
              ))}
            </div>
            <div ref={endRef} />
          </div>

          <form className="chat-input-row" onSubmit={handleSubmit}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={ui.placeholder}
            />
            <button type="submit" className="btn btn-primary btn-sm" aria-label={ui.send}>
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="chat-fab"
        onClick={() => setOpen((v) => !v)}
        aria-label={ui.buttonLabel}
      >
        {open ? <X size={20} /> : <MessageCircle size={20} />}
        <span className="hide-mobile">{ui.buttonLabel}</span>
      </button>
    </div>
  );
}
