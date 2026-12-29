import { createLogger, format, transports, LoggerOptions } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';

const { combine, timestamp, label, printf } = format;

const myFormat = printf(
  ({ level, message, label: logLabel, timestamp: ts }) => {
    return `${ts} [${logLabel}] ${level}: ${message}`;
  },
);

const infotransport = new DailyRotateFile({
  filename: 'info-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  dirname: 'logs/',
  level: 'info',
  handleExceptions: true,
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '14d',
});

const errortransport = new DailyRotateFile({
  filename: 'error-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  dirname: 'logs/',
  level: 'error',
  handleExceptions: true,
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '14d',
});

const myConfig = {
  levels: {
    error: 0,
    warn: 1,
    data: 2,
    info: 3,
    debug: 4,
    verbose: 5,
    silly: 6,
    http: 7,
  },
  colors: {
    error: 'red',
    warn: 'orange',
    data: 'grey',
    info: 'green',
    debug: 'yellow',
    verbose: 'cyan',
    silly: 'magenta',
    http: 'magenta',
  },
};

const myConfiglevelsKeyArray = Object.keys(myConfig.levels);
const lowestLevel = myConfiglevelsKeyArray[myConfiglevelsKeyArray.length - 1];

export function buildCentralLogTransport(
  forwardUrl = process.env.LOG_FORWARD_URL,
  level = process.env.LOG_FORWARD_MIN_LEVEL || 'warn',
): transports.HttpTransportInstance | null {
  if (!forwardUrl?.trim() || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    const parsed = new URL(forwardUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return new transports.Http({
      host: parsed.hostname,
      port: parsed.port
        ? Number(parsed.port)
        : parsed.protocol === 'https:'
          ? 443
          : 80,
      path: `${parsed.pathname}${parsed.search}`,
      ssl: parsed.protocol === 'https:',
      level,
    });
  } catch {
    return null;
  }
}

const centralTransport = buildCentralLogTransport();

export const winstonLogOptions: LoggerOptions = {
  levels: myConfig.levels,
  format: combine(
    label({ label: 'app' }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    format.splat(),
    format.simple(),
    myFormat,
  ),
  transports: [
    new transports.Console({
      level: lowestLevel,
      format: combine(format.colorize(), myFormat),
    }),
    ...(process.env.NODE_ENV === 'test' ? [] : [infotransport, errortransport]),
    ...(centralTransport ? [centralTransport] : []),
  ],
};

export const winstonLog = createLogger({ ...winstonLogOptions });

export const HttpUrlLog = (message: string) => {
  winstonLog.log('info', message, { label: 'Route' });
};

export const HttpPortLog = (port: number | string) => {
  winstonLog.log('debug', 'Nest Application Run In Port %s', port, {
    label: 'Route',
  });
};
