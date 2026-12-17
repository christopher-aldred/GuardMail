import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';

function SessionStatus() {
  const { user, token } = useAuth();
  return token && user ? user.username : 'signed out';
}

const user = JSON.stringify({ id: '1', username: 'demo', role: 'user', customEmail: 'demo@example.org' });

describe('saved session', () => {
  afterEach(() => Reflect.deleteProperty(globalThis, 'localStorage'));

  it.each([
    ['broken JSON', 'token', '{', 'signed out'],
    ['incomplete user', 'token', '{}', 'signed out'],
    ['missing token', null, user, 'signed out'],
    ['valid session', 'token', user, 'demo'],
  ])('renders with %s', (_, token, raw, expected) => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (key: string) => key === 'guardmail_token' ? token : raw },
    });
    const tree = createElement(AuthProvider, { children: createElement(SessionStatus) });
    expect(renderToStaticMarkup(tree)).toBe(expected);
  });
});
