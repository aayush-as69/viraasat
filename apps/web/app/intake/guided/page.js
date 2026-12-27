'use client';
import { Suspense } from 'react';
import GuidedFlow from '@/components/intake/GuidedFlow';
import '@/components/intake/intake.css';

export default function GuidedPage() {
  return (
    <Suspense fallback={null}>
      <GuidedFlow />
    </Suspense>
  );
}
