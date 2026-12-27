import { Table, Column, Model, DataType, Index } from 'sequelize-typescript';

@Table({ tableName: 'evidence_defects', timestamps: false })
export class EvidenceDefectModel extends Model {
  @Column({
    type: DataType.BIGINT,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  })
  declare id: bigint;

  @Index
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare system_id: string;

  @Index
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare severity: string;

  @Column({
    type: DataType.STRING(512),
    allowNull: false,
  })
  declare title: string;

  @Index
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare status: string;

  @Column({
    type: DataType.TEXT,
    allowNull: true,
  })
  declare description: string | null;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare source: string;

  @Column({
    type: DataType.DATE,
    allowNull: false,
  })
  declare recorded_at: Date;

  @Column({
    type: DataType.DATE,
    allowNull: false,
    defaultValue: DataType.NOW,
  })
  declare created_at: Date;
}
