import { Table, Column, Model, DataType } from 'sequelize-typescript';

@Table({ tableName: 'mcp_controls', timestamps: false })
export class McpControlModel extends Model {
  @Column({
    type: DataType.STRING(64),
    allowNull: false,
    primaryKey: true,
  })
  declare control_key: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  declare enabled: boolean;

  @Column({
    type: DataType.DATE,
    allowNull: false,
  })
  declare updated_at: Date;
}
