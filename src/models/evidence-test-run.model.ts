import { Table, Column, Model, DataType, Index } from 'sequelize-typescript';

@Table({ tableName: 'evidence_test_runs', timestamps: false })
export class EvidenceTestRunModel extends Model {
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

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare suite_name: string;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare status: string;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  declare passed_count: number;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  declare failed_count: number;

  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  declare skipped_count: number;

  @Column({
    type: DataType.STRING(512),
    allowNull: true,
  })
  declare evidence_ref: string | null;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
  })
  declare source: string;

  @Index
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
