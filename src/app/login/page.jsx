import Link from 'next/link';
import AuthForm from '../../components/AuthForm.jsx';
import s from './login.module.css';

export default function LoginPage() {
  return (
    <AuthForm action="/api/auth/login" title="Log in" button="Log in" styles={s}
      fields={[['Email', 'email', 'email', 'username'], ['Password', 'password', 'password', 'current-password']]}>
      <p>Setting up the cafe? <Link href="/signup">Create the owner account</Link></p>
    </AuthForm>
  );
}
