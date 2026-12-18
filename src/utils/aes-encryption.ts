// src/utils/aes-encryption.ts
import CryptoJS from 'crypto-js';

/**
 * AES加密工具类
 */
class AESEncryptionUtil {
  private readonly key: string;
  private readonly iv: string;

  constructor(key?: string, iv?: string) {
    // 使用传入的密钥或环境变量中的密钥，否则使用默认值
    this.key = key || import.meta.env.VITE_ENCRYPTION_KEY || '12345678901234567890123456789012'.padEnd(32, '0');
    this.iv = iv || import.meta.env.VITE_ENCRYPTION_IV || '1234567890123456'.padEnd(16, '0');
  }

  /**
   * 加密数据
   * @param data 要加密的数据
   * @returns 加密后的Base64字符串
   */
  encrypt(data: string | Record<string, any>): string {
    try {
      // 如果传入的是对象，则先序列化为JSON字符串
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);

      // 创建密钥和IV
      const key = CryptoJS.enc.Utf8.parse(this.key);
      const iv = CryptoJS.enc.Utf8.parse(this.iv);

      // 执行AES加密
      const encrypted = CryptoJS.AES.encrypt(dataString, key, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      });

      // 返回Base64编码的加密结果
      return encrypted.toString();
    } catch (error) {
      console.error('AES加密失败:', error);
      throw new Error(`AES加密失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 解密数据
   * @param encryptedData 要解密的加密数据(Base64字符串)
   * @returns 解密后的原始字符串
   */
  decrypt(encryptedData: string): string {
    try {
      // 创建密钥和IV
      const key = CryptoJS.enc.Utf8.parse(this.key);
      const iv = CryptoJS.enc.Utf8.parse(this.iv);

      // 执行AES解密
      const decrypted = CryptoJS.AES.decrypt(encryptedData, key, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      });

      // 返回解密后的字符串
      return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (error) {
      console.error('AES解密失败:', error);
      throw new Error(`AES解密失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 解密JSON数据
   * @param encryptedData 要解密的加密数据(Base64字符串)
   * @returns 解密后的对象
   */
  decryptJSON<T = Record<string, any>>(encryptedData: string): T {
    const decryptedString = this.decrypt(encryptedData);
    try {
      return JSON.parse(decryptedString) as T;
    } catch (error) {
      console.error('解析JSON失败:', error);
      throw new Error(`解析JSON失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 加密并存储到localStorage
   * @param key 存储的键名
   * @param data 要存储的数据
   */
  encryptAndSave(key: string, data: string | Record<string, any>): void {
    try {
      const encryptedData = this.encrypt(data);
      localStorage.setItem(key, encryptedData);
    } catch (error) {
      console.error('加密并保存失败:', error);
      throw new Error(`加密并保存失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 从localStorage读取并解密数据
   * @param key 存储的键名
   * @param defaultValue 默认值
   * @returns 解密后的数据
   */
  loadAndDecrypt<T = string>(key: string, defaultValue?: T): T | null {
    try {
      const encryptedData = localStorage.getItem(key);
      if (!encryptedData) {
        return defaultValue || null;
      }

      const decryptedData = this.decrypt(encryptedData);
      // 尝试解析为JSON，如果失败则返回原始字符串
      try {
        return JSON.parse(decryptedData) as T;
      } catch {
        return decryptedData as unknown as T;
      }
    } catch (error) {
      console.error('加载并解密失败:', error);
      return defaultValue || null;
    }
  }

  /**
   * 生成随机密钥
   * @param length 密钥长度，默认32字符
   * @returns 随机生成的密钥
   */
  static generateRandomKey(length: number = 32): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  /**
   * 生成随机IV
   * @param length IV长度，默认16字符
   * @returns 随机生成的IV
   */
  static generateRandomIV(length: number = 16): string {
    return this.generateRandomKey(length);
  }
}

// 创建默认实例
const defaultAESEncryptionUtil = new AESEncryptionUtil();

export {
  AESEncryptionUtil,
  defaultAESEncryptionUtil
};

export default defaultAESEncryptionUtil;
