'use client';

/*
 * The Team page now lives in the Workspace (Team tab, components/TeamPanel.tsx).
 * Old links such as /team, /team?tab=invitations and /team?invite=1 forward there.
 */

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppNavbar } from '@/components/workspace-ui';
import './team-ui.css';

function Forward() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const next = new URLSearchParams();
    const tab = params.get('tab');
    next.set('tab', tab === 'invitations' || tab === 'members' ? tab : 'team');
    if (params.get('invite')) next.set('invite', '1');
    router.replace(`/workspace?${next}`);
  }, [params, router]);
  return null;
}

export default function TeamRedirect() {
  return (
    <>
      <AppNavbar current="workspace" />
      <div className="team-page" />
      <Suspense fallback={null}>
        <Forward />
      </Suspense>
    </>
  );
}
