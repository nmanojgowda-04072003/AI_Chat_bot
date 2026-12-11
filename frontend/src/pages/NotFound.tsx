import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="mt-24 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link className="mt-3 inline-block text-indigo-700 underline" to="/">Go home</Link>
    </div>
  );
}
