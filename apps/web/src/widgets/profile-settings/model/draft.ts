export interface ProfileDraft {
  fullName: string;
  email: string;
  displayName: string;
  bio: string;
  photoUrl: string | null;
}

export interface PasswordDraft {
  current: string;
  next: string;
  confirm: string;
}

export const emptyPassword: PasswordDraft = {
  current: "",
  next: "",
  confirm: "",
};

const BIO_LIMIT = 160;

export { BIO_LIMIT };

export function createProfileDraft(name: string, email = "alex@collab.local"): ProfileDraft {
  return {
    fullName: name,
    email,
    displayName: name,
    bio: "Проектирую доски и стикеры.",
    photoUrl: null,
  };
}

export function passwordError(value: PasswordDraft): string | null {
  if (!value.current || !value.next || !value.confirm) {
    return "Заполните все поля.";
  }

  const longEnough = value.next.length >= 8;
  const hasDigit = /\d/.test(value.next);
  const hasSymbol = /[^A-Za-z0-9А-Яа-яЁё]/.test(value.next);

  if (!longEnough || !hasDigit || !hasSymbol) {
    return "Не меньше 8 символов, одна цифра и один символ.";
  }

  if (value.next !== value.confirm) {
    return "Новый пароль и повтор не совпадают.";
  }

  return null;
}
