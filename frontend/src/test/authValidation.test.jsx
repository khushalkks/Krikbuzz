import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../context/AuthProvider';
import { LoginPage } from '../pages/LoginPage';
import { SignupPage } from '../pages/SignupPage';

describe('Authentication forms', () => {
  it('validates LoginPage fields and completes validation when valid', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(
      screen.getByText(/please enter a valid email address/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/password must be at least 6 characters/i)
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'fan@krikbuzz.live');
    await user.type(screen.getByLabelText(/^password$/i), 'secret123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/validation passed/i)).toBeInTheDocument();
    });
  });

  it('validates SignupPage password match and 8-character rule', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <MemoryRouter>
          <SignupPage />
        </MemoryRouter>
      </AuthProvider>
    );

    await user.type(screen.getByLabelText(/full name/i), 'Aarav');
    await user.type(screen.getByLabelText(/email address/i), 'aarav@test.com');
    await user.type(screen.getByLabelText(/^password/i), 'short');
    await user.type(screen.getByLabelText(/confirm password/i), 'mismatch');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      screen.getByText(/password must be at least 8 characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
  });
});
