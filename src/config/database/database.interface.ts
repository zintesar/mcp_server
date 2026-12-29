export interface IDatabaseConfigAttributes {
  username?: string;
  password?: string;
  database?: string;
  host?: string;
  port?: number | string;
  dialect?: string;
  storage?: string;
  urlDatabase?: string;
  define?: object;
  pool?: object;
  logging?: boolean;
  dialectOptions?: object;
  timezone?: string;
}

export interface IDatabaseConfig {
  development: IDatabaseConfigAttributes;
  test: IDatabaseConfigAttributes;
  uat: IDatabaseConfigAttributes;
  production: IDatabaseConfigAttributes;
}
