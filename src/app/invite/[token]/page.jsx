import { Suspense } from 'react';
import AuthForm from '../../../components/AuthForm.jsx';
import s from './invite.module.css';

async function Join({ params }) {
  const { token } = await params;
  return (
    <AuthForm action="/api/invites/accept" title="Join the team" button="Join" styles={s} extra={{ token }}
      fields={[['Your name', 'name', 'text', 'name'], ['Email', 'email', 'email', 'username'], ['Password (10+ characters)', 'password', 'password', 'new-password']]} />
  );
}

export default function InvitePage({ params }) {
  return <Suspense><Join params={params} /></Suspense>;
}
