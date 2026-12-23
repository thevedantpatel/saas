'use client';

import { AuthSplitShell } from '@/components/auth/AuthSplitShell';

export default function LoginPage() {
  return <AuthSplitShell initialStep="entry" />;
}
