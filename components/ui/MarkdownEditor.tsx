import React, { useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Bold, Italic, List, ListOrdered, Link, Code, Type } from 'lucide-react';
import styles from './MarkdownEditor.module.css';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  collapsedLabel?: string;
  initialCollapsed?: boolean;
}

const MarkdownEditor: React.FC<MarkdownEditorProps> = ({
  value,
  onChange,
  placeholder = 'Escribe aquí...',
  label = 'Observaciones',
  collapsedLabel = '+ Agregar observaciones (Markdown)',
  initialCollapsed = true,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed && !value);
  const [isPreview, setIsPreview] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const insertText = (before: string, after: string = '') => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end);
    const newText = text.substring(0, start) + before + selectedText + after + text.substring(end);

    onChange(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, end + before.length);
    }, 0);
  };

  if (isCollapsed && !value) {
    return (
      <button type="button" onClick={() => setIsCollapsed(false)} className={styles.linkBtn}>
        {collapsedLabel}
      </button>
    );
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <span className={styles.label}>{label}</span>
        <div className={styles.headerActions}>
          <button
            type="button"
            onClick={() => setIsPreview(!isPreview)}
            className={`${styles.modeBtn} ${isPreview ? styles.modeBtnActive : ''}`}
          >
            {isPreview ? 'Editar' : 'Vista previa'}
          </button>
          {initialCollapsed && (
            confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setConfirmClear(false);
                    setIsCollapsed(true);
                  }}
                  className={`${styles.linkBtn} ${styles.dangerLink}`}
                >
                  Confirmar borrar
                </button>
                <button type="button" onClick={() => setConfirmClear(false)} className={styles.linkBtn}>
                  Cancelar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!value) setIsCollapsed(true);
                  else setConfirmClear(true);
                }}
                className={`${styles.linkBtn} ${styles.dangerLink}`}
              >
                Cerrar
              </button>
            )
          )}
        </div>
      </div>

      <div className={styles.box}>
        {!isPreview && (
          <div className={styles.toolbar}>
            <button type="button" className={styles.toolBtn} onClick={() => insertText('**', '**')} title="Negrita"><Bold size={14} /></button>
            <button type="button" className={styles.toolBtn} onClick={() => insertText('_', '_')} title="Cursiva"><Italic size={14} /></button>
            <div className={styles.divider} />
            <button type="button" className={styles.toolBtn} onClick={() => insertText('### ')} title="Título"><Type size={14} /></button>
            <button type="button" className={styles.toolBtn} onClick={() => insertText('- ')} title="Lista"><List size={14} /></button>
            <button type="button" className={styles.toolBtn} onClick={() => insertText('1. ')} title="Lista numerada"><ListOrdered size={14} /></button>
            <div className={styles.divider} />
            <button type="button" className={styles.toolBtn} onClick={() => insertText('[', '](url)')} title="Link"><Link size={14} /></button>
            <button type="button" className={styles.toolBtn} onClick={() => insertText('`', '`')} title="Código"><Code size={14} /></button>
          </div>
        )}

        {isPreview ? (
          <div className={`${styles.preview} markdown-body`}>
            <ReactMarkdown>{value || '_Sin contenido para previsualizar_'}</ReactMarkdown>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className={styles.textarea}
          />
        )}
      </div>
      <p className={styles.hint}>Soporta Markdown (negrita, listas, links)</p>
    </div>
  );
};

export default MarkdownEditor;
