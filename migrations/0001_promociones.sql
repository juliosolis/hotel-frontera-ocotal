CREATE TABLE promociones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  precio TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  fecha_creacion TEXT NOT NULL,
  imagen_clave TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1
);
