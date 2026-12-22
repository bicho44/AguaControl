import React from 'react';
import ReactMarkdown from 'react-markdown';
import styles from './MarkdownEditor.module.css';

interface MarkdownPreviewProps {
  value?: string;
  className?: string;
}

const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ value, className = '' }) => {
  if (!value) return null;

  return (
    <div className={`${styles.previewRoot} markdown-body ${className}`.trim()}>
      <ReactMarkdown>{value}</ReactMarkdown>
    </div>
  );
};

export default MarkdownPreview;
