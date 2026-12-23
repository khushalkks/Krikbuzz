export function validateRequest(schema, target = 'body') {
  return (req, _res, next) => {
    try {
      if (target === 'query') {
        req.validatedQuery = schema.parse(req.query);
      } else {
        req.body = schema.parse(req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
