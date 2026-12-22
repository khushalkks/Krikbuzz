import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useAsyncData } from '../hooks/useAsyncData';

function AsyncHarness({ fetcher }) {
  const { data, isLoading, error, refetch } = useAsyncData(fetcher, []);
  if (isLoading) return <span>Loading...</span>;
  if (error) return <span role="alert">{error.message}</span>;
  return (
    <div>
      <span>{data}</span>
      <button type="button" onClick={refetch}>
        Reload
      </button>
    </div>
  );
}

describe('useAsyncData', () => {
  it('resolves data and supports manual refetch', async () => {
    const user = userEvent.setup();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce('First Payload')
      .mockResolvedValueOnce('Second Payload');

    render(<AsyncHarness fetcher={fetcher} />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('First Payload')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => {
      expect(screen.getByText('Second Payload')).toBeInTheDocument();
    });
  });

  it('captures rejected promises into error state', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('Network down'));
    render(<AsyncHarness fetcher={fetcher} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network down');
    });
  });
});
