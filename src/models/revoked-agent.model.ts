import { Table, Column, Model, DataType } from 'sequelize-typescript';

@Table({ tableName: 'revoked_agents', timestamps: false })
export class RevokedAgentModel extends Model {
  @Column({
    type: DataType.STRING(255),
    allowNull: false,
    primaryKey: true,
  })
  declare agent_id: string;

  @Column({
    type: DataType.STRING(512),
    allowNull: true,
  })
  declare reason: string | null;

  @Column({
    type: DataType.DATE,
    allowNull: false,
  })
  declare revoked_at: Date;
}
