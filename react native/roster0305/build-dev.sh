#!/bin/bash
# EAS Development Build Script

set -e

EMAIL="apneaofficial.backup1@gmail.com"
PASSWORD="ApneA666."
PROJECT_DIR="/data/data/com.termux/files/home/androidapps/roster"

echo "🔐 Bejelentkezés az Expo fiókba..."

# Expo API-n keresztül session adatok szerzése
RESPONSE=$(curl -s -X POST "https://api.expo.dev/v2/auth/loginAsync" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")

# Adatok kinyerése és state.json írása (pipe-on keresztül, nem heredoc)
echo "$RESPONSE" | python3 -c "
import sys, json, os

response = sys.stdin.read()
try:
    d = json.loads(response)
    data = d.get('data', {})
    session_secret = data.get('sessionSecret', '')
    user_id = data.get('userId', '')
    username = data.get('username', '')
    connection = data.get('currentConnection', 'Username-Password-Authentication')

    if not session_secret:
        print('Bejelentkezes sikertelen. Valasz:')
        print(response)
        sys.exit(1)

    state = {
        'auth': {
            'sessionSecret': session_secret,
            'userId': user_id,
            'username': username,
            'currentConnection': connection
        }
    }

    os.makedirs(os.path.expanduser('~/.expo'), exist_ok=True)
    with open(os.path.expanduser('~/.expo/state.json'), 'w') as f:
        json.dump(state, f, indent=2)

    print('Bejelentkezve: ' + (username or 'apneaofficial.backup1'))
except Exception as e:
    print('Hiba: ' + str(e))
    print(response)
    sys.exit(1)
"

cd "$PROJECT_DIR"

echo ""
echo "Development build inditasa..."
echo "  Profil: development (developmentClient + APK)"
echo "  Platform: android"
echo ""

npx eas-cli build \
  --profile development \
  --platform android \
  --non-interactive

echo ""
echo "Build elkuldve!"
echo "  Statusz: https://expo.dev/accounts/apneaofficial.backup1/projects/schedee/builds"
