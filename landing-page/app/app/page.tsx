import { redirect } from 'next/navigation';

export default function AppPage() {
  // Redirect to the static Vite app HTML
  redirect('/app/index.html');
}
