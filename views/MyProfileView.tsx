import React, { useState } from 'react';
import { Camera } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { updatePassword, updateProfile } from 'firebase/auth';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { db, auth as firebaseAuth } from '../firebase/config';
import { LogLevel } from '../types';
import { useDataStore } from '../hooks/useDataStore';
import { Button, Card, Input } from '../src/shared/ui';
import styles from './MyProfileView.module.css';

const MyProfileView: React.FC = () => {
    const { user } = useAuth();
    const { showNotification } = useNotification();
    const { addLog } = useDataStore();

    const [nombre, setNombre] = useState(user?.nombre || '');
    const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        setLoading(true);

        try {
            const userRef = doc(db, 'usuarios', user.id);
            await updateDoc(userRef, {
                nombre,
                avatarUrl,
            });

            if (firebaseAuth.currentUser) {
                await updateProfile(firebaseAuth.currentUser, {
                    displayName: nombre,
                    photoURL: avatarUrl,
                });
            }

            showNotification('Perfil actualizado con éxito. Refresca la página si no ves los cambios.', 'success');
            addLog({
                level: LogLevel.INFO,
                message: 'Usuario actualizó su perfil',
                userId: user.id,
                userEmail: user.email,
            });
        } catch (error: any) {
            console.error(error);
            showNotification('Error al actualizar perfil: ' + error.message, 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            showNotification('Las contraseñas no coinciden', 'error');
            return;
        }
        if (newPassword.length < 6) {
            showNotification('La contraseña debe tener al menos 6 caracteres', 'error');
            return;
        }

        setLoading(true);
        try {
            if (firebaseAuth.currentUser) {
                await updatePassword(firebaseAuth.currentUser, newPassword);
                showNotification('Contraseña actualizada con éxito', 'success');
                setNewPassword('');
                setConfirmPassword('');
            }
        } catch (error: any) {
            console.error(error);
            if (error.code === 'auth/requires-recent-login') {
                showNotification(
                    'Para cambiar la contraseña debes haber iniciado sesión recientemente. Por favor, cierra sesión y vuelve a entrar.',
                    'error'
                );
            } else {
                showNotification('Error al cambiar contraseña: ' + error.message, 'error');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onloadend = () => {
            setAvatarUrl(reader.result as string);
        };
        reader.readAsDataURL(file);
    };

    return (
        <section className={styles.container} aria-labelledby="profile-heading">
            <header className={styles.header}>
                <h1 id="profile-heading" className={styles.title}>Mi Perfil</h1>
                <p className={styles.subtitle}>Gestiona tu información personal y seguridad</p>
            </header>

            <div className={styles.layout}>
                <Card className={styles.profileCard}>
                    <div className={styles.avatarWrapper}>
                        <div className={styles.avatar}>
                            {avatarUrl ? (
                                <img src={avatarUrl} alt={nombre || 'Avatar de usuario'} className={styles.avatarImage} />
                            ) : (
                                <span className={styles.avatarFallback} aria-hidden="true">
                                    {(nombre || 'U').charAt(0).toUpperCase()}
                                </span>
                            )}
                        </div>
                        <label className={styles.uploadButton} aria-label="Cambiar foto de perfil">
                            <Camera size={18} aria-hidden="true" />
                            <input
                                type="file"
                                className={styles.srOnlyInput}
                                accept="image/*"
                                onChange={handleFileUpload}
                            />
                        </label>
                    </div>
                    <h2 className={styles.userName}>{nombre || 'Usuario'}</h2>
                    <span className={styles.roleBadge}>{user?.rol}</span>
                    <p className={styles.email}>{user?.email}</p>
                </Card>

                <div className={styles.formsColumn}>
                    <Card title="Datos Personales">
                        <form onSubmit={handleUpdateProfile} className={styles.form}>
                            <Input
                                label="Nombre Completo"
                                type="text"
                                value={nombre}
                                onChange={(e) => setNombre(e.target.value)}
                                placeholder="Tu nombre"
                                autoComplete="name"
                                required
                            />
                            <div className={styles.actions}>
                                <Button type="submit" disabled={loading}>
                                    {loading ? 'Guardando...' : 'Guardar Cambios'}
                                </Button>
                            </div>
                        </form>
                    </Card>

                    <Card title="Seguridad">
                        <form onSubmit={handleChangePassword} className={styles.form}>
                            <div className={styles.passwordGrid}>
                                <Input
                                    label="Nueva Contraseña"
                                    type="password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="••••••••"
                                    autoComplete="new-password"
                                    minLength={6}
                                />
                                <Input
                                    label="Confirmar Contraseña"
                                    type="password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="••••••••"
                                    autoComplete="new-password"
                                    minLength={6}
                                />
                            </div>
                            <div className={styles.actions}>
                                <Button
                                    type="submit"
                                    variant="secondary"
                                    disabled={loading || !newPassword}
                                >
                                    {loading ? 'Actualizando...' : 'Cambiar Contraseña'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            </div>
        </section>
    );
};

export default MyProfileView;
