# Adatbázis Reset Útmutató

Ha az app továbbra is lefagy skill létrehozáskor, töröld az adatbázist:

## Android Termux:
```bash
# Töröld a régi adatbázist
adb shell run-as com.anonymous.onion rm /data/user/0/com.anonymous.onion/databases/onion.db
```

## Expo Go esetén:
```bash
# Töröld az Expo Go app adatait a telefon beállításaiban:
# Beállítások > Alkalmazások > Expo Go > Tárterület > Adatok törlése
```

## Egyszerűbb megoldás:
```bash
# Az app könyvtárában:
rm -rf .expo
npx expo start --clear
```

Ezután az app újraindításakor tiszta adatbázis jön létre az új sémával.
