import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Button, Card, Input } from '../../src/shared/ui';
import dv from '../../src/shared/ui/DataView.module.css';

const NotesPlugin: React.FC = () => {
  const [notes, setNotes] = useState<string[]>([]);
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('plugin_notes_data');
    if (saved) setNotes(JSON.parse(saved));
  }, []);

  const saveNotes = (updated: string[]) => {
    setNotes(updated);
    localStorage.setItem('plugin_notes_data', JSON.stringify(updated));
  };

  const addNote = () => {
    if (!newNote.trim()) return;
    saveNotes([...notes, newNote]);
    setNewNote('');
  };

  const deleteNote = (index: number) => {
    saveNotes(notes.filter((_, i) => i !== index));
  };

  return (
    <div className={dv.container}>
      <div>
        <h2 className={dv.title}>Notas rápidas</h2>
        <p className={dv.subtitle}>Plugin de ejemplo</p>
      </div>

      <Card>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end', marginBottom: 'var(--space-4)' }}>
          <Input
            label="Nueva nota"
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addNote()}
          />
          <Button onClick={addNote}>Agregar</Button>
        </div>

        {notes.length > 0 ? (
          <div className={dv.grid3}>
            {notes.map((note, index) => (
              <div
                key={index}
                style={{
                  position: 'relative',
                  padding: 'var(--space-4)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-warning-bg)',
                  color: 'var(--color-text)',
                  fontSize: 'var(--text-sm)',
                  whiteSpace: 'pre-wrap',
                }}
              >
                <button
                  type="button"
                  onClick={() => deleteNote(index)}
                  aria-label="Eliminar nota"
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--color-warning)',
                    cursor: 'pointer',
                    padding: 2,
                  }}
                >
                  <X size={14} />
                </button>
                {note}
              </div>
            ))}
          </div>
        ) : (
          <div className={dv.empty}>No hay notas guardadas.</div>
        )}
      </Card>
    </div>
  );
};

export default NotesPlugin;
