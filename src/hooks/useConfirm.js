import { useState, useCallback } from 'react';

export function useConfirm() {
  const [state, setState] = useState({ open: false, message: '', resolve: null });

  const confirm = useCallback((message) => {
    return new Promise((resolve) => {
      setState({ open: true, message, resolve });
    });
  }, []);

  const handleConfirm = useCallback(() => {
    if (state.resolve) state.resolve(true);
    setState({ open: false, message: '', resolve: null });
  }, [state.resolve]);

  const handleCancel = useCallback(() => {
    if (state.resolve) state.resolve(false);
    setState({ open: false, message: '', resolve: null });
  }, [state.resolve]);

  return {
    confirm,
    confirmProps: {
      isOpen: state.open,
      message: state.message,
      onConfirm: handleConfirm,
      onCancel: handleCancel,
    },
  };
}
