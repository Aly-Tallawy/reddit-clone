import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import EmailStep from '../components/signup/EmailStep';
import VerifyStep from '../components/signup/VerifyStep';
import AccountStep from '../components/signup/AccountStep';
import AboutStep from '../components/signup/AboutStep';
import InterestsStep from '../components/signup/InterestsStep';

export default function Register() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [retryIn, setRetryIn] = useState(0);
  const [signupToken, setSignupToken] = useState('');

  if (loading) return null;
  if (user?.onboarded) return <Navigate to="/" replace />;

  // once the account exists, the first three steps are behind us
  const current = user && ['email', 'verify', 'account'].includes(step) ? 'about' : step;

  const goHome = () => navigate('/', { replace: true });

  return (
    <div className="signup-overlay">
      <div className="signup-card">
        {current === 'email' && (
          <EmailStep
            initialEmail={email}
            onClose={goHome}
            onSent={(sentTo, wait) => {
              setEmail(sentTo);
              setRetryIn(wait);
              setStep('verify');
            }}
          />
        )}

        {current === 'verify' && (
          <VerifyStep
            email={email}
            retryIn={retryIn}
            onBack={() => setStep('email')}
            onVerified={(token) => {
              setSignupToken(token);
              setStep('account');
            }}
          />
        )}

        {current === 'account' && (
          <AccountStep
            signupToken={signupToken}
            onBack={() => setStep('email')}
            onCreated={() => setStep('about')}
          />
        )}

        {current === 'about' && <AboutStep onDone={() => setStep('interests')} />}

        {current === 'interests' && <InterestsStep onDone={goHome} />}
      </div>
    </div>
  );
}