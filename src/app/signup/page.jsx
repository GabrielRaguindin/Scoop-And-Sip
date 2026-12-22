import Link from 'next/link';
import AuthForm from '../../components/AuthForm.jsx';
import s from './signup.module.css';

export default function SignupPage() {
  return (
    <AuthForm action="/api/auth/signup" title="Create owner account" button="Create account" styles={s}
      fields={[
        ['Your name', 'name', 'text', 'name'],
        ['Cafe name', 'cafeName', 'text', 'organization'],
        ['Email', 'email', 'email', 'username'],
        ['Password (10+ characters)', 'password', 'password', 'new-password'],
        ['Signup code', 'code', 'password', 'off'],
      ]}>
      <p>Already have an account? <Link href="/login">Log in</Link></p>
    </AuthForm>
  );
}
