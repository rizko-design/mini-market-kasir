const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');
const loginButton = document.getElementById('loginButton');
const loginMessage = document.getElementById('loginMessage');

const displayLoginError = (message) => {
  loginMessage.textContent = message;
};

const redirectIfAuthenticated = () => {
  const token = localStorage.getItem('kasirToken');
  if (token) {
    window.location.href = 'app.html';
  }
};

const handleLogin = async () => {
  const username = loginUsername.value.trim();
  const password = loginPassword.value;

  if (!username || !password) {
    displayLoginError('Username dan password wajib diisi.');
    return;
  }

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || 'Login gagal.');
    }

    const data = await response.json();
    localStorage.setItem('kasirToken', data.token);
    localStorage.setItem('kasirUser', JSON.stringify(data.user));
    window.location.href = 'app.html';
  } catch (error) {
    displayLoginError(error.message);
  }
};

window.addEventListener('DOMContentLoaded', () => {
  redirectIfAuthenticated();
  loginButton.addEventListener('click', handleLogin);
  loginPassword.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      handleLogin();
    }
  });
});
