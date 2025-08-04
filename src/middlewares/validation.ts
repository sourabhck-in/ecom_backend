// apps/backend/src/middlewares/validation.ts
// FIXED: Critical bug - now stores validated data in req.query where controllers expect it

import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

/**
 * Interface for validation options
 */
interface ValidationOptions {
  stripUnknown?: boolean;
  allowUnknown?: boolean;
  abortEarly?: boolean;
}

/**
 * Create validation middleware for request body
 */
export const validateBody = (
  schema: Joi.ObjectSchema,
  options: ValidationOptions = {}
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const validationOptions = {
      stripUnknown: options.stripUnknown ?? true,
      allowUnknown: options.allowUnknown ?? false,
      abortEarly: options.abortEarly ?? false,
      ...options,
    };

    const { error, value } = schema.validate(req.body, validationOptions);

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value,
      }));

      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
      return;
    }

    // Replace request body with validated and sanitized value
    req.body = value;
    next();
  };
};

/**
 * Create validation middleware for query parameters
 * FIXED: Now stores validated data in req.query where controllers expect it
 */
export const validateQuery = (
  schema: Joi.ObjectSchema,
  options: ValidationOptions = {}
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const validationOptions = {
      stripUnknown: options.stripUnknown ?? true,
      allowUnknown: options.allowUnknown ?? false,
      abortEarly: options.abortEarly ?? false,
      ...options,
    };

    const { error, value } = schema.validate(req.query, validationOptions);

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value,
      }));

      res.status(400).json({
        success: false,
        message: 'Query validation failed',
        errors,
      });
      return;
    }

    // FIXED: Store validated data in req.query where controllers expect it
    // This safely overwrites the original query object with validated/sanitized data
    req.query = value;
    next();
  };
};

/**
 * Create validation middleware for request parameters
 * FIXED: Now stores validated data in req.params where controllers expect it
 */
export const validateParams = (
  schema: Joi.ObjectSchema,
  options: ValidationOptions = {}
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const validationOptions = {
      stripUnknown: options.stripUnknown ?? true,
      allowUnknown: options.allowUnknown ?? false,
      abortEarly: options.abortEarly ?? false,
      ...options,
    };

    const { error, value } = schema.validate(req.params, validationOptions);

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value,
      }));

      res.status(400).json({
        success: false,
        message: 'Parameter validation failed',
        errors,
      });
      return;
    }

    // FIXED: Store validated data in req.params where controllers expect it
    // This safely overwrites the original params object with validated/sanitized data
    req.params = value;
    next();
  };
};

/**
 * Sanitize HTML content to prevent XSS
 */
export const sanitizeHtml = (html: string): string => {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .replace(/on\w+='[^']*'/gi, '');
};

/**
 * Middleware to sanitize request data
 */
export const sanitizeRequest = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const sanitizeObject = (obj: any): any => {
    if (typeof obj === 'string') {
      return sanitizeHtml(obj.trim());
    }

    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }

    if (obj && typeof obj === 'object') {
      const sanitized: any = {};
      for (const [key, value] of Object.entries(obj)) {
        sanitized[key] = sanitizeObject(value);
      }
      return sanitized;
    }

    return obj;
  };

  if (req.body) {
    req.body = sanitizeObject(req.body);
  }

  next();
};

/**
 * Common parameter schemas
 */
export const commonParamSchemas = {
  id: Joi.object({
    id: Joi.number().integer().positive().required(),
  }),
};

/**
 * ADDED: Helper function to get validated query data (for backward compatibility)
 * In case any controllers are still using the old pattern
 */
export const getValidatedQuery = (req: Request): any => {
  // Return req.query since that's where validated data is now stored
  return req.query;
};

/**
 * ADDED: Helper function to get validated params data (for backward compatibility)
 */
export const getValidatedParams = (req: Request): any => {
  // Return req.params since that's where validated data is now stored
  return req.params;
};
