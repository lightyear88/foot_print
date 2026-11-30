package com.trailmark.footprint.common;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.apache.catalina.connector.ClientAbortException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Map;
import java.util.stream.Collectors;

/**
 * 全局异常处理。
 *
 * <p>关键约束：FastAPI 的 HTTPException 会返回 {@code {"detail": "..."}}，
 * 前端在十余处按 {@code err.response?.data?.detail} 读取错误文案，
 * 因此这里所有错误响应必须保持完全相同的结构。
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    /** 业务异常 */
    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, Object>> handleApiException(ApiException ex) {
        return ResponseEntity.status(ex.getStatus()).body(detail(ex.getMessage()));
    }

    /**
     * @Valid 校验失败。
     *
     * <p>FastAPI 原始行为是返回 422 + detail 数组，但前端直接把它塞进 toast，
     * 数组会渲染成 "[object Object]"，所以这里统一收敛为 400 + 字符串。
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(this::describe)
                .collect(Collectors.joining("；"));
        return ResponseEntity.badRequest().body(detail(message.isEmpty() ? "参数校验失败" : message));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<Map<String, Object>> handleConstraintViolation(ConstraintViolationException ex) {
        String message = ex.getConstraintViolations().stream()
                .map(ConstraintViolation::getMessage)
                .collect(Collectors.joining("；"));
        return ResponseEntity.badRequest().body(detail(message.isEmpty() ? "参数校验失败" : message));
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<Map<String, Object>> handleBadRequest(Exception ex) {
        return ResponseEntity.badRequest().body(detail("请求参数格式错误"));
    }

    /** 图片超过大小上限 */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, Object>> handleMaxUpload(MaxUploadSizeExceededException ex) {
        return ResponseEntity.badRequest().body(detail("图片大小不能超过10MB"));
    }

    /** 方法级鉴权失败（@PreAuthorize） */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, Object>> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(detail("需要管理员权限"));
    }

    @ExceptionHandler(NoHandlerFoundException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(NoHandlerFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(detail("Not Found"));
    }

    /**
     * 静态资源解析失败。
     *
     * <p>Spring Framework 6.1 起，{@code ResourceHttpRequestHandler} 找不到资源时
     * 抛的是 {@link NoResourceFoundException}，而不是 {@link NoHandlerFoundException}。
     * 不显式处理就会落到下面的兜底分支返回 500 —— 一个打错的静态资源路径
     * 却报"服务器内部错误"，会把排查方向带偏。这里统一收敛为 404。
     */
    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<Map<String, Object>> handleNoResource(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(detail("Not Found"));
    }

    /**
     * 客户端提前断开连接。
     *
     * <p>浏览器中途导航离开、下载被取消、客户端读一半就关闭连接，Tomcat 都会抛这个。
     * 它跟服务端故障无关，但如果落到下面的兜底分支，日志里就会多出一条
     * "未处理异常" 的 ERROR；更糟的是此时响应头往往已经写出去（比如正在传 JS 文件），
     * 兜底分支再去写 JSON 错误体会抛出 HttpMessageNotWritableException，
     * 一个客户端行为就滚出两条异常日志。真出问题时反而被这些噪声淹没了。
     */
    @ExceptionHandler(ClientAbortException.class)
    public void handleClientAbort(ClientAbortException ex) {
        // 客户端已经走了，写响应没有意义；返回 void 即视为已处理，不再向上传播
        log.debug("客户端提前断开连接：{}", ex.getMessage());
    }

    /**
     * 异步请求的响应流已不可写（同样属于客户端提前断开）。
     *
     * <p>Spring 6 在异步分派里会把 ClientAbortException 包成
     * {@link AsyncRequestNotUsableException}，不单独处理仍会落到兜底分支打出 ERROR。
     * 典型场景：地图切页时中断了正在下载的行政区边界 JSON。
     */
    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void handleAsyncAbort(AsyncRequestNotUsableException ex) {
        log.debug("异步响应写入被中断：{}", ex.getMessage());
    }

    /** 兜底 */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleUnexpected(Exception ex) {
        log.error("未处理异常", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(detail("服务器内部错误: " + ex.getMessage()));
    }

    private String describe(FieldError error) {
        return error.getField() + " " + error.getDefaultMessage();
    }

    private Map<String, Object> detail(String message) {
        return Map.of("detail", message);
    }
}
