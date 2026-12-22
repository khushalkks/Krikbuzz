import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PredictionsPage } from '../pages/PredictionsPage';

describe('PredictionsPage', () => {
  it('allows selecting an option and locking the over prediction', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PredictionsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/forecast over 18/i)).toBeInTheDocument();
    });

    const lockButton = screen.getByRole('button', { name: /lock prediction/i });
    expect(lockButton).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /11\+ runs/i }));
    expect(lockButton).toBeEnabled();

    await user.click(lockButton);

    await waitFor(() => {
      expect(screen.getByText('Prediction Locked')).toBeInTheDocument();
      expect(screen.getByText('LOCKED')).toBeInTheDocument();
    });
  });
});
