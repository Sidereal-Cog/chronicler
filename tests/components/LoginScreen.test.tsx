import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginScreen } from '../../src/components/LoginScreen';
import * as browserApi from '../../src/utils/browserApi';

// Helper to flush all promises
const flushPromises = () => act(async () => {
  await new Promise(resolve => setTimeout(resolve, 0));
});

describe('LoginScreen', () => {
  const mockOnLoginSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render login screen with title and button', async () => {
    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    expect(screen.getByRole('heading', { name: 'Sign in with Google' })).toBeInTheDocument();
    expect(screen.getByText(/Connect your Google Calendar to import events/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign in with Google/i })).toBeInTheDocument();
  });

  it('should show privacy note', async () => {
    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    expect(screen.getByText(/Calendar access only. Events go directly to your Google Calendar./i)).toBeInTheDocument();
  });

  it('should handle successful login', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockResolvedValue('test_token');

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    await flushPromises();

    expect(browserApi.getAuthToken).toHaveBeenCalled();
    expect(mockOnLoginSuccess).toHaveBeenCalled();
  });

  it('should show loading state during login', async () => {
    const user = userEvent.setup();
    let resolveToken: (value: string) => void;
    const tokenPromise = new Promise<string>(resolve => {
      resolveToken = resolve;
    });
    vi.spyOn(browserApi, 'getAuthToken').mockReturnValue(tokenPromise);

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    // Check loading state
    expect(await screen.findByText(/Signing in.../i)).toBeInTheDocument();
    expect(loginButton).toBeDisabled();

    // Resolve the promise
    await act(async () => {
      resolveToken!('test_token');
      await flushPromises();
    });

    expect(mockOnLoginSuccess).toHaveBeenCalled();
  });

  it('should display error message on login failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockRejectedValue(
      new Error('Authentication failed')
    );

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    await flushPromises();

    expect(await screen.findByText('Authentication failed')).toBeInTheDocument();
    expect(mockOnLoginSuccess).not.toHaveBeenCalled();
  });

  it('should show the message passed in', async () => {
    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} message="Session expired" />);
    await flushPromises();

    expect(screen.getByText('Session expired')).toBeInTheDocument();
  });

  it('should replace the message passed in with a new sign-in error', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockRejectedValue(
      new Error('Authentication failed')
    );

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} message="Session expired" />);
    await flushPromises();

    await act(async () => {
      await user.click(screen.getByRole('button', { name: /Sign in with Google/i }));
    });
    await flushPromises();

    expect(await screen.findByText('Authentication failed')).toBeInTheDocument();
    expect(screen.queryByText('Session expired')).not.toBeInTheDocument();
  });

  it('should display generic error message for unknown errors', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockRejectedValue('Unknown error');

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    await flushPromises();

    expect(await screen.findByText('Failed to authenticate')).toBeInTheDocument();
  });

  it('should re-enable button after login error', async () => {
    const user = userEvent.setup();
    vi.spyOn(browserApi, 'getAuthToken').mockRejectedValue(
      new Error('Authentication failed')
    );

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    await act(async () => {
      await user.click(loginButton);
    });

    await flushPromises();

    // Button should be enabled again after error
    expect(loginButton).not.toBeDisabled();
  });

  it('should allow retry after failed login', async () => {
    const user = userEvent.setup();
    const getAuthTokenSpy = vi.spyOn(browserApi, 'getAuthToken')
      .mockRejectedValueOnce(new Error('First attempt failed'))
      .mockResolvedValueOnce('test_token');

    render(<LoginScreen onLoginSuccess={mockOnLoginSuccess} />);
    await flushPromises();

    const loginButton = screen.getByRole('button', { name: /Sign in with Google/i });

    // First attempt - fails
    await act(async () => {
      await user.click(loginButton);
    });
    await flushPromises();

    expect(await screen.findByText('First attempt failed')).toBeInTheDocument();
    expect(mockOnLoginSuccess).not.toHaveBeenCalled();

    // Second attempt - succeeds
    await act(async () => {
      await user.click(loginButton);
    });
    await flushPromises();

    expect(getAuthTokenSpy).toHaveBeenCalledTimes(2);
    expect(mockOnLoginSuccess).toHaveBeenCalled();
  });
});
