import { Calendar, Loader } from 'lucide-react';
import { useState } from 'react';
import { getAuthToken } from '../utils/browserApi';

interface LoginScreenProps {
  /** Called after the user signs in */
  onLoginSuccess: () => void;
  /** Why the user was signed out, such as a failed re-authentication. Shown until they try to sign in. */
  message?: string;
}

export const LoginScreen = ({ onLoginSuccess, message }: LoginScreenProps) => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The message from the parent applies only until the user tries to sign in
  const [showMessage, setShowMessage] = useState(true);
  const displayedError = error ?? (showMessage ? message : undefined);

  const handleLogin = async (): Promise<void> => {
    setIsLoggingIn(true);
    setError(null);
    setShowMessage(false);

    try {
      await getAuthToken();
      onLoginSuccess();
    } catch (err) {
      console.error('Login error:', err);
      setError(err instanceof Error ? err.message : 'Failed to authenticate');
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 bg-sc-off-white">
        <div className="text-center max-w-md">
          {/* Icon */}
          <div className="mb-6">
            <Calendar className="w-16 h-16 mx-auto text-sc-blue-dark" />
          </div>

          {/* Title */}
          <h2 className="text-2xl font-semibold text-sc-text-primary mb-3">
            Sign in with Google
          </h2>

          {/* Description */}
          <p className="text-sc-text-secondary mb-8">
            Connect your Google Calendar to import events
          </p>

          {/* Error Message */}
          {displayedError && (
            <div className="mb-6 p-3 bg-sc-error/8 border border-sc-error/30 rounded-md">
              <p className="text-sm text-sc-error-text">{displayedError}</p>
            </div>
          )}

          {/* Login Button */}
          <button
            onClick={handleLogin}
            disabled={isLoggingIn}
            className={`
              w-full py-3 px-6 rounded-sm font-medium text-white
              transition-colors duration-200 flex items-center justify-center gap-2
              ${isLoggingIn
                ? 'bg-sc-text-tertiary cursor-not-allowed'
                : 'bg-sc-blue-dark hover:bg-sc-blue-darker'
              }
            `}
          >
            {isLoggingIn ? (
              <>
                <Loader className="w-5 h-5 animate-spin" />
                Signing in...
              </>
            ) : (
              'Sign in with Google'
            )}
          </button>

          {/* Privacy Note */}
          <p className="text-xs text-sc-text-secondary mt-6">
            Calendar access only. Events go directly to your Google Calendar.
          </p>
        </div>
    </div>
  );
};

export default LoginScreen;
