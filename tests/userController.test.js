const { loginUser } = require('../controller/userController');
const userService = require('../services/userServices');
const AllValidation = require('../validation/AllValidation');

jest.mock('../services/userServices');
jest.mock('../validation/AllValidation', () => ({
  fatchUser: {
    validate: jest.fn()
  }
}));

describe('userController.loginUser', () => {
  let req, res;

  beforeEach(() => {
    req = { body: {} };
    res = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
      json: jest.fn()
    };
    jest.clearAllMocks();
  });

  it('should return 400 if validation fails', async () => {
    AllValidation.fatchUser.validate.mockReturnValue({ 
      error: { details: [{ message: '"email" is required' }] } 
    });

    await loginUser(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.send).toHaveBeenCalledWith('"email" is required');
  });

  it('should return 401 if login fails (NOT FOUND!)', async () => {
    AllValidation.fatchUser.validate.mockReturnValue({ value: req.body });
    userService.login.mockResolvedValue('NOT FOUND!');

    await loginUser(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.send).toHaveBeenCalledWith('NOT FOUND!');
  });

  it('should return token if login succeeds', async () => {
    AllValidation.fatchUser.validate.mockReturnValue({ value: req.body });
    userService.login.mockResolvedValue({ token: 'jwt-token-here' });

    await loginUser(req, res);

    expect(res.send).toHaveBeenCalledWith({ token: 'jwt-token-here' });
  });
});
