import { Calendar, Loader } from 'lucide-react';
import { useState } from 'react';
import { getAuthToken } from '../utils/browserApi';

interface LoginScreenProps {
  onLoginSuccess: () => void;
}

export const LoginScreen = ({ onLoginSuccess }: LoginScreenProps) => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (): Promise<void> => {
    setIsLoggingIn(true);
    setError(null);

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
    <div className="flex-1 flex flex-col items-center justify-center p-8 bg-gray-50">
        <div className="text-center max-w-md">
          {/* Icon */}
          <div className="mb-6">
            <Calendar className="w-16 h-16 mx-auto text-sc-blue" />
          </div>

          {/* Title */}
          <h2 className="text-2xl font-semibold text-gray-800 mb-3">
            Sign in with Google
          </h2>

          {/* Description */}
          <p className="text-gray-600 mb-8">
            Connect your Google Calendar to import events
          </p>

          {/* Error Message */}
          {error && (
            <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-700">{error}</p>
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
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-sc-blue hover:bg-sc-blue/90 active:bg-sc-blue/80'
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
          <p className="text-xs text-gray-500 mt-6">
            Calendar access only. Your data stays private and is never stored.
          </p>
        </div>
    </div>
  );
};

export default LoginScreen;
