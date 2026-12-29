package com.getlancer.chat;

import com.getlancer.shared.ApiError;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Locale;
import java.util.zip.ZipInputStream;
import org.springframework.web.multipart.MultipartFile;

record ChatFile(String name, byte[] bytes, String digest) {
  static String hash(byte[] bytes) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible);
    }
  }

  static ChatFile read(MultipartFile part) {
    String name = part.getOriginalFilename();
    if (name == null || name.length() > 160 || !name.matches("[\\p{L}\\p{N}_() -][\\p{L}\\p{N}_.() -]*")
        || part.isEmpty() || part.getSize() > 5242880) throw invalid();
    try {
      byte[] data = part.getBytes();
      String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
      boolean valid = name.contains(".") && switch (extension) {
        case "png" -> starts(data, "\211PNG\r\n\032\n") && data.length >= 33
            && new String(data,12,4,StandardCharsets.US_ASCII).equals("IHDR");
        case "jpg", "jpeg" -> starts(data, "\377\330\377") && data.length > 4
            && data[data.length-2]==(byte)255 && data[data.length-1]==(byte)217;
        case "pdf" -> starts(data,"%PDF-") && new String(data,Math.max(0,data.length-1024),
            Math.min(1024,data.length),StandardCharsets.ISO_8859_1).contains("%%EOF");
        case "docx" -> wordDocument(data);
        case "txt" -> StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(data))
            .chars().noneMatch(c -> c==0);
        default -> false;
      };
      if (valid) return new ChatFile(name,data,hash(data));
    } catch (IOException | IllegalArgumentException malformed) {
      throw invalid();
    }
    throw invalid();
  }

  private static boolean starts(byte[] data,String prefix) {
    return data.length>=prefix.length() && Arrays.equals(data,0,prefix.length(),
        prefix.getBytes(StandardCharsets.ISO_8859_1),0,prefix.length());
  }

  private static boolean wordDocument(byte[] bytes) throws IOException {
    boolean document=false, types=false;
    int remaining=24*1024*1024, entries=0;
    byte[] buffer=new byte[8192];
    try(var zip=new ZipInputStream(new ByteArrayInputStream(bytes))) {
      for(var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
        String path=entry.getName().toLowerCase(Locale.ROOT);
        if (++entries>512 || path.contains("..") || path.contains("vbaproject")
            || path.contains("embeddings/") || path.endsWith(".exe")) return false;
        document |= path.equals("word/document.xml");
        types |= path.equals("[content_types].xml");
        for(int n;(n=zip.read(buffer))!=-1;) if ((remaining-=n)<0) return false;
      }
    }
    return document && types;
  }

  private static ApiError invalid() {
    return new ApiError(422,"INVALID_ATTACHMENT",
        "Choose a PNG, JPEG, PDF, DOCX or TXT file up to 5 MB with a simple filename.");
  }
}
