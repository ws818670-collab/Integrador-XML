import { useState } from 'react';

export function useProcessingMode() {
  const [processingMode, setProcessingMode] = useState<'manual' | 'automatic'>('manual');
  const [automaticInterval, setAutomaticInterval] = useState<number>(60);

  return {
    processingMode,
    setProcessingMode,
    automaticInterval,
    setAutomaticInterval,
  };
}
