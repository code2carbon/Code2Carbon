import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Team & Permissions — Code2Carbon',
  description: 'Manage institution team members, roles, staff invitations and module-level permissions.',
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return children;
}
