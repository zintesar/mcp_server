import { Table, Column, Model, DataType } from 'sequelize-typescript';

@Table({ tableName: 'audit_logs', timestamps: false })
export class AuditLogModel extends Model {
  @Column({
    type: DataType.BIGINT,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  })
  declare id: bigint;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare agent_id: string;

  @Column({
    type: DataType.STRING(255),
    allowNull: true,
  })
  declare tool_name: string | null;

  @Column({
    type: DataType.STRING(64),
    allowNull: true,
  })
  declare system_id: string | null;

  @Column({
    type: DataType.STRING(16),
    allowNull: false,
  })
  declare decision: 'allow' | 'deny';

  @Column({
    type: DataType.STRING(512),
    allowNull: true,
  })
  declare reason: string | null;

  @Column({
    type: DataType.DATE,
    allowNull: false,
  })
  declare timestamp: Date;
}
