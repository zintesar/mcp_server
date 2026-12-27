import { Table, Column, Model, DataType } from 'sequelize-typescript';

@Table({ tableName: 'logs' })
export class LogModel extends Model {
  @Column({
    type: DataType.BIGINT,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  })
  declare id: bigint;

  @Column({
    type: DataType.STRING(255),
  })
  declare level: string;

  @Column({
    type: DataType.TEXT,
  })
  declare message: string;

  @Column({
    type: DataType.DATE,
  })
  declare createdAt: Date;

  @Column({
    type: DataType.TEXT,
    defaultValue: process.env.SERVICE_NAME || 'nec-mcp-server',
  })
  declare appname: string;

  @Column({
    type: DataType.TEXT,
  })
  declare transactionid: string;
}
