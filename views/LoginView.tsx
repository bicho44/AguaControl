import React, { useState } from 'react';
import { Droplets } from 'lucide-react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { useNotification } from '../context/NotificationContext';
import { Button, Card, Input } from '../src/shared/ui';
import styles from './LoginView.module.css';

const LoginView: React.FC = () => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { showNotification } = useNotification();

  const handleResetConfig = () => {
    if (confirm('¿Estás seguro? Esto borrará la conexión actual y podrás ingresar nuevas credenciales.')) {
      localStorage.removeItem('firebase_config');
      window.location.reload();
    }
  };

  const checkEmailExistsInFirestore = async (targetEmail: string) => {
    try {
      const q = query(collection(db, 'usuarios'), where('email', '==', targetEmail.toLowerCase().trim()), limit(1));
      const snap = await getDocs(q);
      return !snap.empty;
    } catch (error: any) {
      console.error('Error al consultar Firestore:', error);
      if (error.code === 'permission-denied') {
        throw new Error('PERMISSION_DENIED_FIRESTORE');
      }
      return false;
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const cleanEmail = email.toLowerCase().trim();

    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
        showNotification('Cuenta creada y vinculada con éxito.', 'success');
      } else {
        try {
          await signInWithEmailAndPassword(auth, cleanEmail, password);
        } catch (signInError: any) {
          if (signInError.code === 'auth/invalid-credential' || signInError.code === 'auth/user-not-found') {
            try {
              const existsInDB = await checkEmailExistsInFirestore(cleanEmail);
              if (existsInDB) {
                showNotification('Tu perfil existe, pero no tienes contraseña. Por favor, regístrate.', 'error');
                setIsLoading(false);
                return;
              }
            } catch (dbError: any) {
              if (dbError.message === 'PERMISSION_DENIED_FIRESTORE') {
                throw { code: 'permission-denied', message: 'Bloqueo de seguridad en base de datos.' };
              }
            }
          }
          throw signInError;
        }
      }
    } catch (error: any) {
      console.error('Error de autenticación completo:', error);
      let msg = 'Error desconocido de autenticación.';

      if (error.code === 'permission-denied' || error.message?.includes('permission-denied')) {
        msg = 'No tienes permisos suficientes para acceder a la base de datos. Contactá al administrador para revisar las reglas de seguridad de Firestore.';
      } else if (error.code === 'auth/email-already-in-use') {
        msg = 'Este email ya está registrado. Intenta iniciar sesión.';
      } else if (error.code === 'auth/weak-password') {
        msg = 'La contraseña debe tener al menos 6 caracteres.';
      } else if (error.code === 'auth/invalid-email') {
        msg = 'Formato de email inválido.';
      } else if (
        error.code === 'auth/invalid-credential' ||
        error.code === 'auth/user-not-found' ||
        error.code === 'auth/wrong-password'
      ) {
        msg = 'Email o contraseña incorrectos.';
      } else if (error.code === 'auth/network-request-failed') {
        msg = 'Error de red. Verifica tu conexión.';
      } else if (error.code === 'auth/operation-not-allowed') {
        msg = 'El inicio de sesión Email/Pass no está habilitado en Firebase.';
      } else if (error.code === 'auth/invalid-api-key') {
        msg = 'API Key inválida en configuración.';
      } else if (error.code === 'auth/app-not-authorized') {
        msg = 'Dominio no autorizado en Firebase Auth.';
      } else if (error.code === 'auth/too-many-requests') {
        msg = 'Demasiados intentos. Espera unos minutos.';
      }

      showNotification(msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className={styles.page}>
      <Card className={styles.card}>
        <header className={styles.header}>
          <div className={styles.logoBox} aria-hidden="true">
            <Droplets size={22} />
          </div>
          <h1 className={styles.title}>AguaControl</h1>
          <p className={styles.subtitle}>
            {isRegistering ? 'Alta de nuevo usuario' : 'Acceso al sistema'}
          </p>
        </header>

        <form onSubmit={handleAuth} className={styles.form}>
          {isRegistering && (
            <Input
              label="Nombre completo"
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required={isRegistering}
              placeholder="Tu nombre"
              autoComplete="name"
            />
          )}

          <Input
            label="Correo electrónico"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="ejemplo@email.com"
            autoComplete="email"
          />

          <Input
            label="Contraseña"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="••••••••"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
          />

          <Button type="submit" disabled={isLoading} fullWidth size="lg">
            {isLoading ? 'Procesando...' : isRegistering ? 'Crear mi acceso' : 'Entrar'}
          </Button>
        </form>

        <div className={styles.links}>
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering);
              setNombre('');
              setEmail('');
              setPassword('');
            }}
            className={styles.textButton}
          >
            {isRegistering ? '¿Ya tenés cuenta? Iniciar sesión' : '¿No tenés contraseña aún? Registrate'}
          </button>

          <button type="button" onClick={handleResetConfig} className={styles.resetButton}>
            Configuración de conexión
          </button>
        </div>
      </Card>

      <p className={styles.hint}>
        Si sos vendedor o repartidor, registrate con el mismo email que te asignó el administrador para heredar tus permisos y rutas.
      </p>
    </main>
  );
};

export default LoginView;
