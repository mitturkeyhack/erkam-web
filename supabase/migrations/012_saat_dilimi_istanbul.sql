-- Gün hesapları (current_date) İstanbul saatine göre olsun (UTC'de gece 00:00–03:00 arası yanlış gün çıkıyordu)
alter database postgres set timezone to 'Europe/Istanbul';
alter role authenticated set timezone to 'Europe/Istanbul';
alter role anon set timezone to 'Europe/Istanbul';
alter role service_role set timezone to 'Europe/Istanbul';
