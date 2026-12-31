import { useEffect, useState } from 'react';

// A message to edit and copy. Nothing here can send it.
export default function MessageBox({ id, text: written, by }) {
  const [text, setText] = useState(written);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setText(written);
    setCopied(false);
  }, [written]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <label htmlFor={id}>Your message</label>
      <textarea
        id={id}
        rows={14}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setCopied(false);
        }}
      />
      <div className="row">
        <button type="button" className="secondary" onClick={copy}>
          {copied ? 'Copied' : 'Copy message'}
        </button>
        <span className="small" role="status">
          {by} Read it, then send it yourself.
        </span>
      </div>
    </>
  );
}
